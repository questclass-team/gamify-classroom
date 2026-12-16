using System.Collections.Concurrent;
using QuestClass.Core.Common.Game;

namespace QuestClass.Core.IntegrationTests.Infrastructure
{
    /// <summary>
    /// Game's rewards endpoint (SCRUM-103): a reward is recorded once per source key, and the key is refused with other
    /// contents. Tests can make Game unavailable or lose its answers to check that a grade survives a failed send.
    /// </summary>
    public sealed class FakeGameRewards : IGameRewards
    {
        private readonly ConcurrentDictionary<string, GameReward> _recorded = new();

        /// <summary>False: every send fails, as when Game is down.</summary>
        public bool Available { get; set; } = true;

        /// <summary>True: Game records the reward, but core never hears about it, as after a timeout.</summary>
        public bool LosesAnswers { get; set; }

        /// <summary>The rewards Game has recorded, one per source key.</summary>
        public IReadOnlyList<GameReward> Recorded => [.. _recorded.Values];

        public Task<bool> TrySendAsync(GameReward reward, CancellationToken cancellationToken = default)
        {
            if (!Available)
            {
                return Task.FromResult(false);
            }

            var recorded = _recorded.GetOrAdd(reward.SourceKey, reward);
            return Task.FromResult(recorded == reward && !LosesAnswers);
        }

        public void Reset()
        {
            Available = true;
            LosesAnswers = false;
            _recorded.Clear();
        }
    }
}
