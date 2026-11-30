import { Transform, type TransformFnParams } from 'class-transformer';
import { IsOptional, IsString, Matches } from 'class-validator';
import { CreateUserDto } from './create-user.dto';

export class AdminCreateUserDto extends CreateUserDto {
  // Read the raw JSON value so implicit conversion cannot turn false into text.
  @Transform(({ obj, key }: TransformFnParams) => {
    const value = (obj as Record<string, unknown>)[key];
    return typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value >= 0
      ? String(value)
      : value;
  })
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  identifier?: string | null;
}
