using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Common.Game;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    /// <summary>The columns <c>pending_reward_*</c> of a table whose rows keep a reward until Game confirms it.</summary>
    public static class PendingRewardMapping
    {
        /// <summary>All three columns are set or none; a waiting reward is above 0.</summary>
        public const string Constraint =
            "(pending_reward_points IS NULL) = (pending_reward_reason IS NULL) " +
            "AND (pending_reward_points IS NULL) = (pending_reward_awarded_by IS NULL) " +
            "AND (pending_reward_points IS NULL OR pending_reward_points > 0)";

        public static void Configure(ComplexPropertyBuilder<PendingReward> reward)
        {
            reward.Property(pending => pending.Points).HasColumnName("pending_reward_points");
            reward.Property(pending => pending.Reason)
                .HasColumnName("pending_reward_reason")
                .HasMaxLength(GameReward.ReasonMaxLength);
            reward.Property(pending => pending.AwardedBy)
                .HasColumnName("pending_reward_awarded_by")
                .HasMaxLength(PendingReward.AwardedByMaxLength);
        }
    }
}
