import { checkCascade, CascadeDelete } from './cascade';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DatabaseService } from '../database/database.service';
import { AccessController } from './access.controller';
import { checkAction, RequireAction, type Actor } from './actions';

@Injectable()
export class ActionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly db: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: Actor; method: string; params: { id: string } }>();
    const actor = request.user;
    if (!actor || (actor.type !== 'admin' && actor.type !== 'system'))
      return true;
    if (request.method === 'GET' && context.getClass() !== AccessController)
      return true;

    // Read current grants on writes even when a session predates a role change.
    const current = await this.db.userinfo.findUnique({
      where: { id: actor.id },
      select: {
        type: true,
        adminAccess: { select: { disabledActions: true } },
      },
    });
    if (current?.type !== actor.type) throw new ForbiddenException();
    if (actor.type === 'admin') {
      actor.disabledActions = current.adminAccess?.disabledActions ?? [];
      const required = this.reflector.get(RequireAction, context.getHandler());
      if (required) checkAction(actor, required);
      const parent = this.reflector.get(CascadeDelete, context.getHandler());
      if (parent)
        await checkCascade(this.db, actor, parent, +request.params.id);
    }
    return true;
  }
}
