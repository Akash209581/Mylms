import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn,
} from 'typeorm';
import { Exam } from './exam.entity';
import { User } from './user.entity';

@Entity('exam_assignments')
export class ExamAssignment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'exam_id' })
  examId: number;

  @ManyToOne(() => Exam, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'exam_id' })
  exam: Exam;

  @Column({ name: 'student_id' })
  studentId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student: User;

  /** Set when staff let this student in after the entry window closed. */
  @Column({ name: 'late_entry_allowed', default: false })
  lateEntryAllowed: boolean;

  @CreateDateColumn({ name: 'assigned_at' })
  assignedAt: Date;
}
