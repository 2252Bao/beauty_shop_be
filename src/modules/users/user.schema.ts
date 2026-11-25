import { z } from "zod";

export const createUserSchema = z.object({
  employeeCode: z.string().trim().min(1),
  username: z.string().trim().min(1),
  password: z.string().min(1),
  fullName: z.string().trim().min(1),
  email: z.string().trim().email(),
  phoneNumber: z.string().trim().min(1),
  roleIds: z.array(z.number().int().positive()).min(1),
});

export const listUsersQuerySchema = z.object({
  keyword: z.string().optional(),
  status: z.enum(["ACTIVE", "LOCKED"]).optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export const usernameParamSchema = z.string().trim().min(1);

export const updateUserRolesSchema = z.object({
  roleIds: z.array(z.number().int().positive()).min(1, "Tài khoản phải có ít nhất một vai trò"),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type UpdateUserRolesInput = z.infer<typeof updateUserRolesSchema>;
