using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class QuizAttemptConfiguration : IEntityTypeConfiguration<QuizAttempt>
    {
        public void Configure(EntityTypeBuilder<QuizAttempt> builder)
        {
            builder.ToTable(
                "quiz_attempts",
                tableBuilder =>
                {
                    tableBuilder.HasCheckConstraint("ck_quiz_attempts_number", "number >= 1");
                    // Ending an attempt and grading it is one step.
                    tableBuilder.HasCheckConstraint(
                        "ck_quiz_attempts_submitted",
                        "(submitted_at IS NULL) = (points IS NULL) AND (points IS NULL OR points >= 0) " +
                        "AND (submitted_at IS NOT NULL OR NOT timed_out)");
                });

            builder.HasKey(attempt => attempt.Id);

            builder.Property(attempt => attempt.Id)
                .ValueGeneratedNever();

            builder.HasOne<Quiz>()
                .WithMany()
                .HasForeignKey(attempt => attempt.ActivityId)
                .OnDelete(DeleteBehavior.Cascade);

            // Restrict: users are soft-deleted, their rows stay.
            builder.HasOne<User>()
                .WithMany()
                .HasForeignKey(attempt => attempt.StudentId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.HasIndex(attempt => new { attempt.ActivityId, attempt.StudentId, attempt.Number })
                .IsUnique();

            // One running attempt per student and quiz; it also finds the attempts whose time has run out.
            builder.HasIndex(attempt => new { attempt.ActivityId, attempt.StudentId })
                .IsUnique()
                .HasFilter("submitted_at IS NULL");

            builder.Property(attempt => attempt.Points)
                .HasPrecision(6, 2);

            builder.OwnsMany(attempt => attempt.Answers, answers => answers.ToJson("answers"));

            builder.Ignore(attempt => attempt.IsRunning);
        }
    }
}
