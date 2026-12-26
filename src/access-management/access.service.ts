import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { ACTIONS } from './actions';

@Injectable()
export class AccessService {
  constructor(private readonly db: DatabaseService) {}

  admins() {
    return this.db.userinfo.findMany({
      where: { type: 'admin' },
      select: { id: true, name: true, lastName: true },
      orderBy: [{ lastName: 'asc' }, { name: 'asc' }, { id: 'asc' }],
    });
  }

  async read(id: number) {
    const admin = await this.db.userinfo.findUnique({
      where: { id, type: 'admin' },
      select: { adminAccess: { select: { disabledActions: true } } },
    });
    if (!admin) throw new NotFoundException();
    return {
      actions: ACTIONS,
      disabledActions: admin.adminAccess?.disabledActions ?? [],
    };
  }

  async save(id: number, disabledActions: string[]) {
    const result = await this.db.userinfo.update({
      where: { id, type: 'admin' },
      data: {
        adminAccess: {
          upsert: { create: { disabledActions }, update: { disabledActions } },
        },
      },
      select: { adminAccess: { select: { disabledActions: true } } },
    });
    return result.adminAccess;
  }
}
