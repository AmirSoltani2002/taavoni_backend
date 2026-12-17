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

  private async createUser(createUserDto: CreateUserDto) {
    //if (!file) throw new BadRequestException('National card file is required');
    const {accepted, ...rest} = createUserDto;
    rest.password = await PasswordService.hashPassword(rest.password);
    const user =  await this.usersService.create(rest);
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
  async createByAdmin(@Body() createUserDto: AdminCreateUserDto) {
    const user = await this.createUser(createUserDto);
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
  removeProfile(@Request() req) {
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
  async update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    const { password, ..._rest } = updateUserDto;
    if (password !== undefined) {
      const targetUser = await this.usersService.findOne(+id);
      if (!targetUser) throw new NotFoundException();
      if (ADMIN_TYPES.has(targetUser.type ?? ''))
        throw new ForbiddenException();
    }
    if (password) {
      updateUserDto.password = await PasswordService.hashPassword(password);
    }
    const updatedUser = await this.usersService.update(+id, updateUserDto);
    return { ...updatedUser, password: undefined };
  }

  @Roles(['system', 'admin'])
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.usersService.remove(+id);
  }
}
