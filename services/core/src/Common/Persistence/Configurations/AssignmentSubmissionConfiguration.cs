using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Common.Game;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class AssignmentSubmissionConfiguration : IEntityTypeConfiguration<AssignmentSubmission>
    {
        public void Configure(EntityTypeBuilder<AssignmentSubmission> builder)
        {
            builder.ToTable(
                "assignment_submissions",
                tableBuilder =>
                {
                    // A row is a hand-in, a grade or both.
                    tableBuilder.HasCheckConstraint(
                        "ck_assignment_submissions_handed_in_or_graded",
                        "submitted_at IS NOT NULL OR points IS NOT NULL");
                    tableBuilder.HasCheckConstraint(
                        "ck_assignment_submissions_grade",
                        "(points IS NULL) = (graded_at IS NULL) AND (points IS NULL) = (feedback IS NULL) " +
                        "AND (points IS NULL OR points >= 0)");
                    tableBuilder.HasCheckConstraint(
                        "ck_assignment_submissions_rewarded_points",
                        "rewarded_points >= 0");
                    tableBuilder.HasCheckConstraint(
                        "ck_assignment_submissions_pending_reward",
                        "(pending_reward_points IS NULL) = (pending_reward_reason IS NULL) " +
                        "AND (pending_reward_points IS NULL) = (pending_reward_awarded_by IS NULL) " +
                        "AND (pending_reward_points IS NULL OR pending_reward_points > 0)");
                });

            builder.HasKey(submission => new { submission.ActivityId, submission.StudentId });

            // Deleting an assignment deletes the work handed in for it.
            builder.HasOne<CourseActivity>()
                .WithMany()
                .HasForeignKey(submission => submission.ActivityId)
                .OnDelete(DeleteBehavior.Cascade);

            // Restrict: users are soft-deleted, their rows stay.
            builder.HasOne<User>()
                .WithMany()
                .HasForeignKey(submission => submission.StudentId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.HasOne<User>()
                .WithMany()
                .HasForeignKey(submission => submission.GradedById)
                .OnDelete(DeleteBehavior.Restrict);

            builder.HasIndex(submission => submission.StudentId);

            builder.HasMany(submission => submission.Files)
                .WithOne()
                .HasForeignKey(file => new { file.ActivityId, file.StudentId })
                .OnDelete(DeleteBehavior.Cascade);

            builder.Navigation(submission => submission.Files)
                .AutoInclude();

            builder.Property(submission => submission.Text)
                .HasMaxLength(AssignmentSubmission.TextMaxLength)
                .IsRequired();

            builder.Property(submission => submission.Feedback)
                .HasMaxLength(AssignmentSubmission.FeedbackMaxLength);

            builder.ComplexProperty(
                submission => submission.PendingReward,
                reward =>
                {
                    reward.Property(pending => pending.Points).HasColumnName("pending_reward_points");
                    reward.Property(pending => pending.Reason)
                        .HasColumnName("pending_reward_reason")
                        .HasMaxLength(GameReward.ReasonMaxLength);
                    reward.Property(pending => pending.AwardedBy)
                        .HasColumnName("pending_reward_awarded_by")
                        .HasMaxLength(PendingReward.AwardedByMaxLength);
                });

            builder.Property(submission => submission.Version)
                .IsRowVersion();

            builder.Ignore(submission => submission.IsGraded);
        }
    }
}
