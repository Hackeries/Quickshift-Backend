/**
 * Auth audiences. An access/refresh token is scoped to exactly one audience, and the JWT
 * guard refuses a token whose audience doesn't match the route — an app token can never
 * authenticate an admin endpoint, and vice-versa (Master Spec §3, build-brief M2).
 */
export enum AuthAudience {
  APP = 'app',
  ADMIN = 'admin',
}

/** App-user roles (Master Spec §3). One role per phone for MVP. */
export enum AppRole {
  CUSTOMER = 'customer',
  DRIVER = 'driver',
}

/** Admin roles (Master Spec §3). Ops/Support must never change pricing or commission. */
export enum AdminRole {
  SUPER_ADMIN = 'super_admin',
  OPS = 'ops',
  FINANCE = 'finance',
}

export type AnyRole = AppRole | AdminRole;

export enum AccountStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  BLOCKED = 'blocked',
}

/** Polymorphic subject/actor discriminator used by refresh tokens and audit logs. */
export enum SubjectType {
  USER = 'user',
  ADMIN = 'admin',
  SYSTEM = 'system',
}

export enum TokenType {
  ACCESS = 'access',
  REFRESH = 'refresh',
}
