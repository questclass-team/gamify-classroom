using System.Collections.Concurrent;
using QuestClass.Core.Common.Game;

namespace QuestClass.Core.IntegrationTests.Infrastructure
{
    /// <summary>
    /// Game's rewards endpoint as SCRUM-103 describes it: a reward is recorded once per source key. Tests can make it
    /// unavailable to check that a grade survives a failed send.
    /// </summary>
    public sealed class FakeGameRewards : IGameRewards
    {
        private readonly ConcurrentDictionary<string, GameReward> _recorded = new();

        /// <summary>False: every send fails, as when Game is down.</summary>
        public bool Available { get; set; } = true;

        /// <summary>The rewards Game has recorded, one per source key.</summary>
        public IReadOnlyList<GameReward> Recorded => [.. _recorded.Values];

        public Task<bool> TrySendAsync(GameReward reward, CancellationToken cancellationToken = default)
        {
            if (!Available)
            {
                return Task.FromResult(false);
            }

            _recorded.TryAdd(reward.SourceKey, reward);
            return Task.FromResult(true);
        }

        public void Reset()
        {
            Available = true;
            _recorded.Clear();
        }
    }
}
