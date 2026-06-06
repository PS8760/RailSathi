import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../lib/database/prisma.service";
import { CreateUserDto } from "./dto/create-user.dto";
import { UpdateUserDto } from "./dto/update-user.dto";
import * as argon2 from "argon2";

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateUserDto) {
    const passwordHash = await argon2.hash(dto.password);
    return this.prisma.user.create({ data: { username: dto.username, role: dto.role, passwordHash: passwordHash } });
  }

  async findAll() {
    return this.prisma.user.findMany({ select: { id: true, username: true, role: true, email: true } });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException("User not found");
    return user;
  }

  async update(id: string, dto: UpdateUserDto) {
    return this.prisma.user.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    return this.prisma.user.delete({ where: { id } });
  }
}
