import { RoleName } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: RoleName;
}

export interface JwtPayload {
  sub: string;
  email: string;
  role: RoleName;
  type: 'access';
}

export interface Paginated<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}
