// This is to handle db logic for user

import { type User, UserModel } from "../models/user";

export const createUser = async (user: User) => {
  return UserModel.create(user);
};
