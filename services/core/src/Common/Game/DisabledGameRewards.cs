namespace QuestClass.Core.Common.Game
{
    /// <summary>
    /// Used until Game has its internal rewards endpoint (SCRUM-103): nothing is sent, so grades keep
    /// <c>rewardedPoints</c> at what was really sent and their points go to Game once it can take them.
    /// </summary>
    public sealed class DisabledGameRewards : IGameRewards
    {
        private readonly ILogger<DisabledGameRewards> _logger;

        public DisabledGameRewards(ILogger<DisabledGameRewards> logger)
        {
            _logger = logger;
        }

        public Task<bool> TrySendAsync(GameReward reward, CancellationToken cancellationToken = default)
        {
            _logger.LogInformation(
                "Game reward not sent: Game has no internal rewards endpoint yet. SourceKey: {SourceKey}, Points: {Points}",
                reward.SourceKey,
                reward.Points);

            return Task.FromResult(false);
        }
    }
}
