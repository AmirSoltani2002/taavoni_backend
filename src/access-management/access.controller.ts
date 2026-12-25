import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Put,
  Request,
} from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { AccessService } from './access.service';
import type { Actor } from './actions';
import { UpdateAccessDto } from './dto/update-access.dto';

@Controller('access-management')
export class AccessController {
  constructor(private readonly access: AccessService) {}

  @Roles(['system'])
  @Get('admins')
  admins() {
    return this.access.admins();
  }

  @Roles(['system'])
  @Get('admins/:id')
  read(@Param('id', ParseIntPipe) id: number) {
    return this.access.read(id);
  }

  @Roles(['system'])
  @Put('admins/:id')
  save(@Param('id', ParseIntPipe) id: number, @Body() body: UpdateAccessDto) {
    return this.access.save(id, body.disabledActions);
  }

  @Get('me')
  me(@Request() { user }: { user: Actor }) {
    return { type: user.type, disabledActions: user.disabledActions ?? [] };
  }
}
