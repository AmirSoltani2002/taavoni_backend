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
  Patch,
  Param,
  Delete,
  ParseArrayPipe,
  Request,
  UseInterceptors,
} from '@nestjs/common';
import { SubprojectsService } from './subprojects.service';
import { CreateSubprojectDto } from './dto/create-subproject.dto';
import { UpdateSubprojectDto } from './dto/update-subproject.dto';
import { Roles } from 'src/auth/roles.decorator';

@Controller('subprojects')
export class SubprojectsController {
  constructor(private readonly subprojectsService: SubprojectsService) {}

  @Roles(['admin', 'system'])
  @RequireAction('projects.manage')
  @Post('multiple')
  createMany(
    @Body(
      new ParseArrayPipe({
        items: CreateSubprojectDto,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    createSubprojectDto: CreateSubprojectDto[],
    @Request() { user }: { user: Actor },
  ) {
    if (createSubprojectDto.some((unit) => unit.userId != null))
      checkAction(user, 'units.assign');
    return Promise.all(
      createSubprojectDto.map((data) => this.subprojectsService.create(data)),
    );
  }

  @Roles(['admin', 'system'])
  @RequireAction('projects.manage')
  @Post()
  create(
    @Body() createSubprojectDto: CreateSubprojectDto,
    @Request() { user }: { user: Actor },
  ) {
    if (createSubprojectDto.userId != null) checkAction(user, 'units.assign');
    return this.subprojectsService.create(createSubprojectDto);
  }

  @Roles(['admin', 'system'])
  @Get('all')
  findAll() {
    return this.subprojectsService.findAll();
  }

  @Roles(['admin', 'system'])
  @Get('user/:id')
  findAllByUser(@Param('id') id: number) {
    return this.subprojectsService.findAllByUser(+id);
  }

  @UseInterceptors()
  @Get('profile')
  findMy(@Request() req: { user: Actor }) {
    return this.subprojectsService.findAllByUser(req['user'].id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.subprojectsService.findOne(+id);
  }

  @Roles(['admin', 'system'])
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateSubprojectDto: UpdateSubprojectDto,
    @Request() { user }: { user: Actor },
  ) {
    const { userId, ...details } = updateSubprojectDto;
    if (userId !== undefined) checkAction(user, 'units.assign');
    if (
      userId === undefined ||
      Object.values(details).some((value) => value !== undefined)
    ) {
      checkAction(user, 'projects.manage');
    }
    return this.subprojectsService.update(+id, updateSubprojectDto);
  }

  @Roles(['admin', 'system'])
  @CascadeDelete('subprojects')
  @RequireAction('projects.delete')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.subprojectsService.remove(+id);
  }
}
