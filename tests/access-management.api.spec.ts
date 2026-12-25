import { UserDocController } from '../src/user-doc/user-doc.controller';
import { UserDocService } from '../src/user-doc/user-doc.service';
import { DatabaseModule } from '../src/database/database.module';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AccessModule } from '../src/access-management/access.module';
import { ActionGuard } from '../src/access-management/action.guard';
import { ACTIONS } from '../src/access-management/actions';
import { AuthGuard, GlobalGuard, RolesGuard } from '../src/auth/auth.guard';
import { SessionService } from '../src/auth/session.service';
import { DatabaseService } from '../src/database/database.service';
import { ProjectsController } from '../src/projects/projects.controller';
import { ProjectsService } from '../src/projects/projects.service';
import { SubprojectsController } from '../src/subprojects/subprojects.controller';
import { SubprojectsService } from '../src/subprojects/subprojects.service';
import { TransactionController } from '../src/transaction/transaction.controller';
import { TransactionService } from '../src/transaction/transaction.service';
import { FinalTransactionController } from '../src/final-transaction/final-transaction.controller';
import { FinalTransactionService } from '../src/final-transaction/final-transaction.service';
import { UsersController } from '../src/users/users.controller';
import { UsersService } from '../src/users/users.service';
import { OtherChatsService } from '../src/other-chats/other-chats.service';
import { OtherTicketsService } from '../src/other-tickets/other-tickets.service';

describe('Access management API', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];
  const db = {
    userinfo: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    preSelling: { count: jest.fn() },
    subProject: { count: jest.fn() },
  };
  const writes = {
    create: jest.fn(),
    verify: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    findOne: jest.fn(),
  };
  const jwt = { verifyAsync: jest.fn() };
  const cookie = 'tokenut=test-session';
  const base = '/api/access-management';
  const target = base + '/admins/7';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [DatabaseModule, AccessModule],
      controllers: [
        ProjectsController,
        SubprojectsController,
        TransactionController,
        FinalTransactionController,
        UsersController,
        UserDocController,
      ],
      providers: [
        AuthGuard,
        RolesGuard,
        { provide: APP_GUARD, useClass: GlobalGuard },
        { provide: APP_GUARD, useClass: ActionGuard },
        { provide: JwtService, useValue: jwt },
        {
          provide: SessionService,
          useValue: { isActive: () => Promise.resolve(true) },
        },
        ...[
          UsersService,
          UserDocService,
          OtherTicketsService,
          OtherChatsService,
          ProjectsService,
          SubprojectsService,
          TransactionService,
          FinalTransactionService,
        ].map((provide) => ({ provide, useValue: writes })),
      ],
    })
      .overrideProvider(DatabaseService)
      .useValue(db)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
    server = app.getHttpServer() as Parameters<typeof request>[0];
  });
  afterAll(async () => {
    await app.close();
  });
  function login(type: string, ...disabledActions: string[]) {
    jwt.verifyAsync.mockImplementation(() => Promise.resolve({ id: 1, type }));
    db.userinfo.findUnique.mockResolvedValue({
      type,
      adminAccess: disabledActions.length ? { disabledActions } : null,
    });
  }
  beforeEach(() => {
    jest.resetAllMocks();
    login('system');
    writes.findOne.mockResolvedValue({
      id: 7,
      userId: 2,
      type: 'free',
      accepted: false,
      isConfirmed: true,
    });
    writes.update.mockResolvedValue({ id: 7 });
  });
  it('GET /api/access-management/admins returns only admin identifiers and names', async () => {
    db.userinfo.findMany.mockResolvedValue([
      { id: 7, name: 'A', lastName: 'B' },
    ]);
    await request(server)
      .get(base + '/admins')
      .set('Cookie', cookie)
      .expect(200, [{ id: 7, name: 'A', lastName: 'B' }]);
    expect(db.userinfo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { type: 'admin' },
        select: { id: true, name: true, lastName: true },
      }),
    );
  });
  it('GET /api/access-management/admins/:id defaults to all 15 actions enabled', async () => {
    expect(new Set(ACTIONS.map((action) => action.key)).size).toBe(15);
    await request(server)
      .get(target)
      .set('Cookie', cookie)
      .expect(200, { actions: ACTIONS, disabledActions: [] });
    expect(db.userinfo.findUnique).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { id: 7, type: 'admin' } }),
    );
  });
  it('PUT /api/access-management/admins/:id replaces restrictions only on an admin', async () => {
    const data = { disabledActions: ['users.delete'] };
    db.userinfo.update.mockResolvedValue({ adminAccess: data });
    await request(server)
      .put(target)
      .set('Cookie', cookie)
      .send(data)
      .expect(200, data);
    expect(db.userinfo.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 7, type: 'admin' },
        data: { adminAccess: { upsert: { create: data, update: data } } },
      }),
    );
  });
  it('GET /api/access-management/me reflects changes on the same session', async () => {
    login('admin');
    await request(server)
      .get(base + '/me')
      .set('Cookie', cookie)
      .expect(200, { type: 'admin', disabledActions: [] });
    await request(server)
      .patch('/api/projects/4')
      .set('Cookie', cookie)
      .send({ name: 'Test' })
      .expect(200);
    db.userinfo.findUnique.mockResolvedValue({
      type: 'admin',
      adminAccess: { disabledActions: ['projects.manage'] },
    });
    await request(server)
      .get(base + '/me')
      .set('Cookie', cookie)
      .expect(200, { type: 'admin', disabledActions: ['projects.manage'] });
    await request(server)
      .patch('/api/projects/4')
      .set('Cookie', cookie)
      .send({ name: 'Test' })
      .expect(403);
    expect(writes.update).toHaveBeenCalledTimes(1);
  });
  it.each([
    { disabledActions: ['unknown'] },
    { disabledActions: ['users.delete', 'users.delete'] },
    { disabledActions: 'users.delete' },
    { disabledActions: [], type: 'admin' },
    {},
  ])('rejects invalid input %j', async (body) => {
    await request(server)
      .put(target)
      .set('Cookie', cookie)
      .send(body)
      .expect(400);
    expect(db.userinfo.update).not.toHaveBeenCalled();
  });
  it.each(['admin', 'free'])('denies access management to %s', async (type) => {
    login(type);
    await request(server)
      .get(base + '/admins')
      .set('Cookie', cookie)
      .expect(403);
    await request(server).get(target).set('Cookie', cookie).expect(403);
    await request(server)
      .put(target)
      .set('Cookie', cookie)
      .send({ disabledActions: [] })
      .expect(403);
    expect(db.userinfo.update).not.toHaveBeenCalled();
  });
  it('rejects missing and stale system sessions', async () => {
    await request(server)
      .get(base + '/me')
      .expect(401);
    db.userinfo.findUnique.mockResolvedValue({ type: 'admin' });
    await request(server).get(target).set('Cookie', cookie).expect(403);
  });
  it('prevents promotion, editing system accounts, and changing restricted member fields', async () => {
    login('admin', 'users.approve', 'users.resetPassword', 'users.manage');
    await request(server)
      .patch('/api/users/profile')
      .set('Cookie', cookie)
      .send({ type: 'system' })
      .expect(403);
    for (const body of [
      { type: 'admin' },
      { accepted: true },
      { password: 'example' },
      { name: 'A' },
    ]) {
      await request(server)
        .patch('/api/users/7')
        .set('Cookie', cookie)
        .send(body)
        .expect(403);
    }
    login('admin');
    writes.findOne.mockResolvedValue({ type: 'system' });
    await request(server)
      .patch('/api/users/7')
      .set('Cookie', cookie)
      .send({ name: 'A' })
      .expect(403);
    expect(writes.update).not.toHaveBeenCalled();
  });
  it('copies restrictions on admin creation and rejects creating system users', async () => {
    login('admin', 'payments.delete');
    const body = {
      name: 'A',
      lastName: 'B',
      nationalNumber: '123',
      sex: 'male',
      password: 'example',
    };
    await request(server)
      .post('/api/users/admin')
      .set('Cookie', cookie)
      .send({ ...body, type: 'system' })
      .expect(403);
    await request(server)
      .post('/api/users/admin')
      .set('Cookie', cookie)
      .send({ ...body, type: 'admin' })
      .expect(201);
    expect(writes.create).toHaveBeenCalledWith(
      expect.objectContaining({
        adminAccess: { create: { disabledActions: ['payments.delete'] } },
      }),
    );
  });
  it.each(['transaction', 'final-transaction'])(
    'separates payment entry and approval for %s',
    async (path) => {
      const route = '/api/' + path + '/7';
      login('admin', 'payments.approve');
      await request(server)
        .patch(route)
        .set('Cookie', cookie)
        .field('amount', '500')
        .expect(200);
      expect(writes.update).toHaveBeenCalledWith(
        7,
        expect.objectContaining({ amount: 500, isConfirmed: false }),
      );
      await request(server)
        .patch(route)
        .set('Cookie', cookie)
        .send({ isConfirmed: true })
        .expect(403);
      login('admin', 'payments.manage', 'payments.delete');
      await request(server)
        .patch(route)
        .set('Cookie', cookie)
        .send({ isConfirmed: true })
        .expect(200);
      await request(server)
        .patch(route)
        .set('Cookie', cookie)
        .send({ isConfirmed: true, amount: 900 })
        .expect(403);
      await request(server).delete(route).set('Cookie', cookie).expect(403);
      expect(writes.update).toHaveBeenCalledTimes(2);
    },
  );
  it('separates assignments from unit changes, including bulk writes', async () => {
    login('admin', 'units.assign');
    await request(server)
      .patch('/api/subprojects/7')
      .set('Cookie', cookie)
      .send({ userId: null })
      .expect(403);
    await request(server)
      .post('/api/subprojects/multiple')
      .set('Cookie', cookie)
      .send([
        {
          area: 20,
          floor: 1,
          roomCount: 2,
          blockId: 1,
          direction: 'east',
          userId: 2,
        },
      ])
      .expect(403);
    login('admin', 'projects.manage');
    await request(server)
      .patch('/api/subprojects/7')
      .set('Cookie', cookie)
      .send({ userId: 2 })
      .expect(200);
    await request(server)
      .patch('/api/subprojects/7')
      .set('Cookie', cookie)
      .send({ userId: 2, area: 25 })
      .expect(403);
    expect(writes.create).not.toHaveBeenCalled();
  });
  it('checks document edits, deletion and verification independently', async () => {
    writes.findOne.mockResolvedValue({
      id: 8,
      userId: 7,
      user: { id: 7, type: 'free' },
      detail: 'test',
    });
    login('admin', 'documents.manage');
    await request(server)
      .delete('/api/user-doc/8')
      .set('Cookie', cookie)
      .expect(403);
    await request(server)
      .patch('/api/user-doc/8')
      .set('Cookie', cookie)
      .send({ detail: 'title' })
      .expect(403);
    await request(server)
      .patch('/api/user-doc/8/verify')
      .set('Cookie', cookie)
      .expect(200);
    login('admin', 'documents.verify');
    await request(server)
      .patch('/api/user-doc/8/verify')
      .set('Cookie', cookie)
      .expect(403);
    await request(server)
      .patch('/api/user-doc/8')
      .set('Cookie', cookie)
      .send({ detail: 'title' })
      .expect(200);
    expect(writes.update).toHaveBeenCalledWith(
      8,
      expect.objectContaining({ validation: false }),
      false,
    );
  });

  it('blocks indirect payment deletion via a project', async () => {
    login('admin', 'payments.delete');
    db.preSelling.count.mockResolvedValue(1);
    await request(server)
      .delete('/api/projects/3')
      .set('Cookie', cookie)
      .expect(403);
    expect(writes.remove).not.toHaveBeenCalled();
  });
});
