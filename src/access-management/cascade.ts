import { Reflector } from '@nestjs/core';
import { ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { DatabaseService } from '../database/database.service';
import { type Actor, restricted } from './actions';

export type CascadeTarget =
  | 'users'
  | 'projects'
  | 'blocks'
  | 'subprojects'
  | 'pre-selling';

export const CascadeDelete = Reflector.createDecorator<CascadeTarget>();

// A parent delete can also remove receipts, presales, documents or assignments.
export async function checkCascade(
  db: DatabaseService,
  actor: Actor,
  target: CascadeTarget,
  id: number,
) {
  const payments = restricted(actor, 'payments.delete');
  const presales = restricted(actor, 'presales.delete');
  const assignments = restricted(actor, 'units.assign');
  const docs = restricted(actor, 'documents.manage');

  const sale: Prisma.preSellingWhereInput = presales
    ? {}
    : { transaction: { some: {} } };
  const units: Prisma.subProjectWhereInput[] = [];
  if (assignments) units.push({ userId: { not: null } });
  if (payments)
    units.push({ finalTransaction: { some: {} } }, { invoice: { some: {} } });

  let blocked = false;
  if (target === 'users') {
    const affected: Prisma.userinfoWhereInput[] = [
      { type: { in: ['admin', 'system'] } },
    ];
    if (assignments) affected.push({ subProjects: { some: {} } });
    if (docs) affected.push({ userDocs: { some: {} } });
    if (payments)
      affected.push(
        { transactions: { some: {} } },
        { finalTransaction: { some: {} } },
        { invoices: { some: {} } },
      );
    if (presales || payments) affected.push({ preSellings: { some: sale } });
    blocked = !!(await db.userinfo.count({ where: { id, OR: affected } }));
  } else if (target === 'pre-selling') {
    blocked =
      payments &&
      !!(await db.transaction.count({ where: { presellingId: id } }));
  } else {
    if (target === 'projects' && (presales || payments)) {
      blocked = !!(await db.preSelling.count({
        where: { projectId: id, ...sale },
      }));
    }
    if (units.length) {
      const scope =
        target === 'projects'
          ? { block: { projectId: id } }
          : target === 'blocks'
            ? { blockId: id }
            : { id };
      blocked ||= !!(await db.subProject.count({
        where: { ...scope, OR: units },
      }));
    }
  }
  if (blocked)
    throw new ForbiddenException(
      'شما مجوز حذف این حساب یا تغییر سوابق وابسته را ندارید',
    );
}
