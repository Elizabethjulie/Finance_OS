import "next-auth";

declare module "next-auth" {
  interface User {
    pwv?: string;
  }

  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      pwv?: string;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    pwv?: string;
  }
}