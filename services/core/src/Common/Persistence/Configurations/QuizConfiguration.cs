using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class QuizConfiguration : IEntityTypeConfiguration<Quiz>
    {
        public void Configure(EntityTypeBuilder<Quiz> builder)
        {
            builder.ToTable(
                "quizzes",
                tableBuilder =>
                {
                    tableBuilder.HasCheckConstraint(
                        "ck_quizzes_limits",
                        $"attempts_allowed BETWEEN 1 AND {Quiz.AttemptsMax} AND " +
                        $"(time_limit_minutes IS NULL OR time_limit_minutes BETWEEN 1 AND {Quiz.TimeLimitMaxMinutes})");
                    tableBuilder.HasCheckConstraint(
                        "ck_quizzes_grading",
                        $"grading IN ('{QuizGradings.Best}', '{QuizGradings.Last}')");
                    tableBuilder.HasCheckConstraint(
                        "ck_quizzes_reveal",
                        $"reveal IN ('{QuizReveals.Immediately}', '{QuizReveals.AfterClose}', '{QuizReveals.Never}')");
                    tableBuilder.HasCheckConstraint(
                        "ck_quizzes_questions",
                        $"question_count BETWEEN 0 AND {Quiz.QuestionsMax} AND (question_count = 0) = (max_points = 0)");
                });

            // One quiz per activity: the activity id is the key, and the quiz goes with its activity.
            builder.HasKey(quiz => quiz.ActivityId);

            builder.Property(quiz => quiz.ActivityId)
                .ValueGeneratedNever();

            builder.HasOne<CourseActivity>()
                .WithOne(activity => activity.Quiz)
                .HasForeignKey<Quiz>(quiz => quiz.ActivityId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.Property(quiz => quiz.Grading)
                .HasMaxLength(16)
                .IsRequired();

            builder.Property(quiz => quiz.Reveal)
                .HasMaxLength(16)
                .IsRequired();

            builder.Property(quiz => quiz.MaxPoints)
                .HasPrecision(6, 2);
        }
    }
}
