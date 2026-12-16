using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class QuizRewardConfiguration : IEntityTypeConfiguration<QuizReward>
    {
        public void Configure(EntityTypeBuilder<QuizReward> builder)
        {
            builder.ToTable(
                "quiz_rewards",
                tableBuilder =>
                {
                    tableBuilder.HasCheckConstraint("ck_quiz_rewards_rewarded_points", "rewarded_points >= 0");
                    tableBuilder.HasCheckConstraint("ck_quiz_rewards_pending_reward", PendingRewardMapping.Constraint);
                });

            builder.HasKey(reward => new { reward.ActivityId, reward.StudentId });

            builder.HasOne<Quiz>()
                .WithMany()
                .HasForeignKey(reward => reward.ActivityId)
                .OnDelete(DeleteBehavior.Cascade);

            // Restrict: users are soft-deleted, their rows stay.
            builder.HasOne<User>()
                .WithMany()
                .HasForeignKey(reward => reward.StudentId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.ComplexProperty(reward => reward.PendingReward, PendingRewardMapping.Configure);
        }
    }
}
