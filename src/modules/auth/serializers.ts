import type { User } from "@/db/schema";

export const UserConfigSerializer = (user: User) => {
  return {
    email: user.email,
    phone_number: user.phone_number,
    first_name: user.first_name,
    last_name: user.last_name,
    user_profile_image: user.user_profile_image,
    created_at: user.created_at,
  };
};
