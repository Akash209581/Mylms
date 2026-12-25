import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const Trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class SqlQuestionDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @Trim() @IsString() @IsNotEmpty() @MaxLength(10000) description: string;
  @IsIn(['EASY', 'MEDIUM', 'HARD']) difficulty: string;
  @Trim() @IsString() @IsNotEmpty() @MaxLength(50000) setupSql: string;
  @IsOptional() @Trim() @IsString() @MaxLength(50000) hiddenSetupSql?: string;
  @Trim() @IsString() @IsNotEmpty() @MaxLength(10000) solutionSql: string;
  @IsBoolean() orderMatters: boolean;
}

export class SqlQueryDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(10000) query: string;
}
