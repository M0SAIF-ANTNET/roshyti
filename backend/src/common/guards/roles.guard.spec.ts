import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleName } from '@prisma/client';
import { RolesGuard } from './roles.guard';

function contextFor(user?: { role: RoleName }): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

function reflectorWith(roles: RoleName[] | undefined): Reflector {
  return { getAllAndOverride: () => roles } as unknown as Reflector;
}

describe('RolesGuard', () => {
  it('allows a route with no role requirement', () => {
    expect(new RolesGuard(reflectorWith(undefined)).canActivate(contextFor())).toBe(true);
  });

  it('allows a matching role', () => {
    const guard = new RolesGuard(reflectorWith([RoleName.ADMIN]));
    expect(guard.canActivate(contextFor({ role: RoleName.ADMIN }))).toBe(true);
  });

  it('denies a different role', () => {
    const guard = new RolesGuard(reflectorWith([RoleName.ADMIN]));
    expect(() => guard.canActivate(contextFor({ role: RoleName.PATIENT }))).toThrow(ForbiddenException);
  });

  it('denies an unauthenticated request even on a role-restricted route', () => {
    const guard = new RolesGuard(reflectorWith([RoleName.PHARMACY]));
    expect(() => guard.canActivate(contextFor(undefined))).toThrow(ForbiddenException);
  });

  it('does not treat ADMIN as a super-role implicitly', () => {
    const guard = new RolesGuard(reflectorWith([RoleName.PHARMACY]));
    expect(() => guard.canActivate(contextFor({ role: RoleName.ADMIN }))).toThrow(ForbiddenException);
  });
});
