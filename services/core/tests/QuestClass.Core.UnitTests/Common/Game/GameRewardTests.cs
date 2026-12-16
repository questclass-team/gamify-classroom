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
    }
}
