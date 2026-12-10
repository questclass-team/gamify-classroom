using Microsoft.Extensions.Logging.Abstractions;
using QuestClass.Core.Common.Game;
using Shouldly;

namespace QuestClass.Core.UnitTests.Common.Game
{
    public sealed class GameRewardTests
    {
        [Fact]
        public void ReasonFor_ShortTitle_ShouldKeepItWhole()
        {
            GameReward.ReasonFor("Zadanie", "Historyjki").ShouldBe("Zadanie: Historyjki");
        }

        [Fact]
        public void ReasonFor_LongTitle_ShouldCutItWithAnEllipsisToGamesLimit()
        {
            var reason = GameReward.ReasonFor("Zadanie", new string('T', 300));

            reason.Length.ShouldBe(GameReward.ReasonMaxLength);
            reason.ShouldEndWith("TT…");
        }

        [Fact]
        public async Task DisabledGameRewards_ShouldSendNothing()
        {
            var rewards = new DisabledGameRewards(NullLogger<DisabledGameRewards>.Instance);
            var reward = new GameReward(Guid.NewGuid(), Guid.NewGuid(), 5, "Zadanie: X", "assignment:a:b:5", "core");

            (await rewards.TrySendAsync(reward)).ShouldBeFalse();
        }
    }
}
