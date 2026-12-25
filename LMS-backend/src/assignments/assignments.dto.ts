import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsInt, IsISO8601, IsNotEmpty, IsOptional,
  IsString, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';

const Trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class QuestionSetDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(200) name: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ArrayUnique() @IsInt({ each: true }) questionIds: number[];
}

export class QuestionFilterDto {
  @IsOptional() @IsIn(['MCQ', 'CODING']) kind?: string;
  @IsOptional() @IsString() @MaxLength(100) topic?: string;
  @IsOptional() @IsString() @MaxLength(100) company?: string;
  @IsOptional() @IsIn(['VERY_EASY', 'EASY', 'MEDIUM', 'HARD', 'VERY_HARD']) difficulty?: string;
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30) count?: number;
}

export class EditAssignmentDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsOptional() @Trim() @IsString() @MaxLength(2000) description?: string;
  @IsISO8601() dueAt: string;
}

export class CreateAssignmentDto extends EditAssignmentDto {
  @IsInt() setId: number;
}

export class ChoiceDto {
  @IsInt() @Min(0) @Max(9) selected: number;
}

export class CodeDto {
  @IsString() @IsNotEmpty() @MaxLength(20) language: string;
  @IsString() @IsNotEmpty() @MaxLength(65536) code: string;
}

export class PracticeAnswerDto {
  @IsInt() questionId: number;
  @IsInt() @Min(0) @Max(9) selected: number;
}

export class PracticeCheckDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ArrayUnique((a) => a?.questionId)
  @ValidateNested({ each: true }) @Type(() => PracticeAnswerDto)
  answers: PracticeAnswerDto[];
}
