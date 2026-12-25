import {
  RequireAction,
  checkAction,
  type Actor,
} from '../access-management/actions';
import { CascadeDelete } from '../access-management/cascade';
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  Request,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  Patch,
  UseInterceptors,
} from '@nestjs/common';
import { PasswordService } from 'src/auth/config';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { AdminCreateUserDto } from './dto/admin-create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { Public, Roles } from 'src/auth/roles.decorator';
import { OtherTicketsService } from 'src/other-tickets/other-tickets.service';
import { OtherChatsService } from 'src/other-chats/other-chats.service';

const ADMIN_TYPES = new Set(['admin', 'system']);

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService, 
              private readonly otherTicketsService: OtherTicketsService,
              private readonly otherChatsService: OtherChatsService) {}

  @Public(true)
  @Post()
  async create(@Body() createUserDto: CreateUserDto) {
    if (createUserDto.type && ADMIN_TYPES.has(createUserDto.type)) {
      throw new ForbiddenException(
        'Administrative accounts cannot use public signup',
      );
    }
    return this.createUser(createUserDto);
  }

  private async createUser(
    createUserDto: CreateUserDto,
    disabledActions?: string[],
  ) {
    //if (!file) throw new BadRequestException('National card file is required');
    const {accepted, ...rest} = createUserDto;
    rest.password = await PasswordService.hashPassword(rest.password);
    const user = await this.usersService.create({
      ...rest,
      ...(disabledActions?.length
        ? { adminAccess: { create: { disabledActions } } }
        : {}),
    });
    // const ticketBody = {
    //   userId: user.id,
    //   type: 'signup',
    // };
    // const ticket = await this.otherTicketsService.create(ticketBody);
    // const chatBody = {
    //   senderId: user.id,
    //   ticketId: ticket.id,
    //   message: `من، ${user.name} ${user.lastName} با کدملی ${user.nationalNumber}، درخواست ثبتنام در سیستم تعاونی مسکن شماره سه کارکنان دانشگاه تهران را دارم.`
    // };
    // const _chat = await this.otherChatsService.create(chatBody);
    return user;
  }

  @Roles(['system', 'admin'])
  @Post('admin')
  async createByAdmin(
    @Body() createUserDto: AdminCreateUserDto,
    @Request() { user: actor }: { user: Actor },
  ) {
    const creatingAdmin = createUserDto.type === 'admin';
    if (actor.type === 'admin' && createUserDto.type === 'system') {
      throw new ForbiddenException();
    }
    checkAction(actor, creatingAdmin ? 'admins.manage' : 'users.manage');
    const user = await this.createUser(
      createUserDto,
      creatingAdmin ? actor.disabledActions : undefined,
    );
    return { ...user, password: undefined };
  }

  @Roles(['system', 'admin'])
  @Get()
  findAll() {
    return this.usersService.findAll();
  }

  @Get('pre-selling')
  getPreSellingUser(@Request() req) {
    const userId = req['user'].id;
    return this.usersService.getPreSellingUser(userId);
  }

  @UseInterceptors() //to override cache
  @Get('profile')
  async profile(@Request() req): Promise<any> {
    const userId = req['user'].id;
    const user = await this.usersService.findOne(userId);
    if(!user)
      throw new NotFoundException();
    const {password, ...rest} = user;
    return rest;
  }

  @Patch('profile')
  async updateProfile(
    @Body() updateUserDto: UpdateUserDto,
    @Request() req: { user: { id: number; type: string } },
  ) {
    if (
      req.user.type === 'admin' &&
      updateUserDto.type !== undefined &&
      updateUserDto.type !== req.user.type
    )
      throw new ForbiddenException();
    if (
      updateUserDto.identifier !== undefined &&
      !ADMIN_TYPES.has(req['user'].type)
    ) {
      throw new ForbiddenException(
        'Only admin or system can change identifier',
      );
    }
    const {password, ..._rest} = updateUserDto;
    if((updateUserDto?.type && !['admin', 'system'].includes(req['user'].type) && ['admin', 'system'].includes(updateUserDto.type) ) || updateUserDto?.accepted !== undefined  ){
      throw new UnauthorizedException();
    }
    if(password){
      updateUserDto.password = await PasswordService.hashPassword(password)
    }
    const updatedUser = await this.usersService.update(+req['user'].id, updateUserDto);
    const {password: _pass, ...rest} = updatedUser;
    return rest;
  }

  @Delete('profile')
  removeProfile(@Request() req: { user: Actor }) {
    if (req.user.type === 'admin') throw new ForbiddenException();
    return this.usersService.remove(+req['user'].id);
  }

  @Get('national/:nationalNumber')
  async findOneByNationalNumber(
    @Param('nationalNumber') nationalNumber: string,
    @Request() req: { user: { id: number; type: string } },
  ) {
    const user = await this.usersService.findOneByNationalNumber(nationalNumber);
    if(!user)
      throw new NotFoundException();
    const {password, ...rest} = user;
    if (!ADMIN_TYPES.has(req['user'].type) && user.id !== req['user'].id) {
      return { ...rest, identifier: undefined };
    }
    return rest;
  }

  @Get('email/:email')
  async findOneByEmail(
    @Param('email') email: string,
    @Request() req: { user: { id: number; type: string } },
  ) {
    const user = await this.usersService.findOneByEmail(email);
    if(!user)
      throw new NotFoundException();
    const {password, ...rest} = user;
    if (!ADMIN_TYPES.has(req['user'].type) && user.id !== req['user'].id) {
      return { ...rest, identifier: undefined };
    }
    return rest;
  }

  @Roles(['system', 'admin'])
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const user =  await this.usersService.findOne(+id);
    if(!user)
      throw new NotFoundException();
    const {password, ...rest} = user;
    return rest;
  }

  @Roles(['admin', 'system'])
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Request() { user: actor }: { user: Actor },
  ) {
    const { password, accepted, type, ...profile } = updateUserDto;
    if (actor.type === 'admin' || password !== undefined) {
      const target = await this.usersService.findOne(+id);
      if (!target) throw new NotFoundException();
      if (password !== undefined && ADMIN_TYPES.has(target.type ?? '')) {
        throw new ForbiddenException();
      }
      if (actor.type === 'admin') {
        const administrative = target.type === 'admin';
        if (
          target.type === 'system' ||
          (type !== undefined &&
            type !== target.type &&
            (administrative || ADMIN_TYPES.has(type ?? ''))) ||
          (administrative &&
            accepted !== undefined &&
            accepted !== target.accepted)
        )
          throw new ForbiddenException();
        if (accepted !== undefined && accepted !== target.accepted)
          checkAction(actor, 'users.approve');
        if (password !== undefined) checkAction(actor, 'users.resetPassword');
        if (
          (type !== undefined && type !== target.type) ||
          Object.values(profile).some((value) => value !== undefined)
        )
          checkAction(actor, administrative ? 'admins.manage' : 'users.manage');
      }
    }
    if (password) {
      updateUserDto.password = await PasswordService.hashPassword(password);
    }
    const updatedUser = await this.usersService.update(+id, updateUserDto);
    return { ...updatedUser, password: undefined };
  }

  @Roles(['system', 'admin'])
  @CascadeDelete('users')
  @RequireAction('users.delete')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.usersService.remove(+id);
  }
}
