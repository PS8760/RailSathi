import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../lib/database/prisma.service";
import { CreateUserDto } from "./dto/create-user.dto";
import { UpdateUserDto } from "./dto/update-user.dto";
import * as bcrypt from "bcryptjs";

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateUserDto) {
    const passwordHash = await bcrypt.hash(dto.password, 12);
    return this.prisma.user.create({ data: { name: dto.name, email: dto.email, role: dto.role, passwordHash } });
  }

  async findAll() {
    return this.prisma.user.findMany({ select: { id: true, name: true, role: true, email: true } });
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
