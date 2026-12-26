import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

const users = 'مدیریت کاربران';
const payments = 'مدیریت مالی';
const projects = 'مدیریت پروژه‌ها';

export const ACTIONS = [
  {
    key: 'users.manage',
    group: users,
    title: 'ایجاد و ویرایش کاربران',
    description:
      'ایجاد حساب عضو و ویرایش اطلاعات هویتی، تماس، عضویت، ایثارگری، شناسه و تصویر پروفایل اعضا.',
  },
  {
    key: 'admins.manage',
    group: users,
    title: 'ایجاد و ویرایش ادمین‌ها',
    description:
      'ایجاد ادمین با دسترسی‌های فعلی خود و ویرایش مشخصات و تصویر ادمین‌های دیگر، بدون تغییر نقش، رمز عبور یا دسترسی آن‌ها.',
  },
  {
    key: 'users.approve',
    group: users,
    title: 'تأیید کاربران',
    description:
      'تأیید حساب عضو از فهرست کاربران یا پروفایل و لغو تأیید حساب از پروفایل عضو.',
  },
  {
    key: 'users.resetPassword',
    group: users,
    title: 'تغییر رمز عبور کاربران',
    description:
      'تعیین رمز عبور جدید برای اعضا، بدون امکان تغییر رمز عبور ادمین‌های دیگر یا مدیران سامانه.',
  },
  {
    key: 'users.delete',
    group: users,
    title: 'حذف کاربران',
    description:
      'حذف دائمی حساب عضو و سوابق او. اگر عضو مدرک، پیش‌فروش، رسید یا واحد دارد، مجوز مدیریت مدارک، حذف پیش‌فروش، حذف رسید یا لغو تخصیص همان مورد نیز لازم است.',
  },
  {
    key: 'documents.manage',
    group: users,
    title: 'مدیریت مدارک کاربران',
    description:
      'افزودن، ویرایش عنوان، جایگزینی فایل‌ها و حذف مدارک اعضا. بدون مجوز تأیید، مدارک جدید یا ویرایش‌شده در انتظار تأیید می‌مانند.',
  },
  {
    key: 'documents.verify',
    group: users,
    title: 'تأیید مدارک کاربران',
    description:
      'تأیید مدارک در انتظار بررسی اعضا و تأیید خودکار مدارکی که خودتان برای آن‌ها بارگذاری می‌کنید.',
  },
  {
    key: 'payments.manage',
    group: payments,
    title: 'ثبت و ویرایش رسیدهای پرداخت',
    description:
      'ثبت و ویرایش رسیدهای پیش‌فروش و ساخت، شامل عضو، مبلغ، تاریخ، مشخصات بانکی و افزودن، جایگزینی یا حذف فایل رسید. بدون مجوز تأیید، حتی رسید تأییدشده پس از ویرایش به وضعیت در انتظار تأیید برمی‌گردد.',
  },
  {
    key: 'payments.approve',
    group: payments,
    title: 'تأیید رسیدهای پرداخت',
    description:
      'تأیید یا لغو تأیید رسیدهای پیش‌فروش و ساخت از فهرست رسیدها یا پروفایل عضو و تعیین وضعیت تأیید هنگام ثبت یا ویرایش.',
  },
  {
    key: 'payments.delete',
    group: payments,
    title: 'حذف رسیدهای پرداخت',
    description:
      'حذف دائمی رسید پرداخت پیش‌فروش یا ساخت، چه تأیید شده باشد و چه در انتظار تأیید باشد.',
  },
  {
    key: 'projects.manage',
    group: projects,
    title: 'ایجاد و ویرایش پروژه‌ها',
    description:
      'ایجاد و ویرایش مشخصات و موقعیت پروژه، بلوک‌ها، طبقات منفی، مشخصات واحدها و مدیریت تصاویر و مدارک پروژه و واحدها.',
  },
  {
    key: 'projects.delete',
    group: projects,
    title: 'حذف پروژه‌ها',
    description:
      'حذف دائمی پروژه، بلوک یا واحد و اطلاعات وابسته، به شرط داشتن مجوز حذف پیش‌فروش‌ها و پرداخت‌های مرتبط و لغو تخصیص واحدها.',
  },
  {
    key: 'presales.manage',
    group: projects,
    title: 'ثبت و ویرایش پیش‌فروش‌ها',
    description:
      'ثبت و تغییر عضو، پروژه، متراژ و مبلغ محاسبه‌شدهٔ پیش‌فروش، بدون تغییر رسیدهای پرداخت آن.',
  },
  {
    key: 'presales.delete',
    group: projects,
    title: 'حذف پیش‌فروش‌ها',
    description:
      'حذف دائمی پیش‌فروش عضو و رسیدهای مرتبط با آن، به شرط داشتن مجوز حذف رسیدها در صورت وجود پرداخت.',
  },
  {
    key: 'units.assign',
    group: projects,
    title: 'تخصیص واحد به کاربران',
    description:
      'اختصاص واحد به عضو، انتقال آن به عضو دیگر یا لغو تخصیص، بدون تغییر مشخصات فیزیکی واحد.',
  },
] as const;

export type Action = (typeof ACTIONS)[number]['key'];
export const RequireAction = Reflector.createDecorator<Action>();

export type Actor = {
  id: number;
  type?: string | null;
  disabledActions?: string[];
};

export function restricted(actor: Actor, action: Action) {
  return actor.type === 'admin' && !!actor.disabledActions?.includes(action);
}

export function checkAction(actor: Actor, action: Action) {
  if (restricted(actor, action))
    throw new ForbiddenException('شما مجوز انجام این عملیات را ندارید');
}

export function checkPayment(
  actor: Actor,
  body: { isConfirmed?: boolean },
  creating: boolean,
) {
  if (actor.type !== 'admin') return;
  const { isConfirmed, ...fields } = body;
  if (isConfirmed !== undefined) checkAction(actor, 'payments.approve');
  if (
    creating ||
    isConfirmed === undefined ||
    Object.values(fields).some((value) => value !== undefined)
  ) {
    checkAction(actor, 'payments.manage');
    if (restricted(actor, 'payments.approve')) body.isConfirmed = false;
  }
}
