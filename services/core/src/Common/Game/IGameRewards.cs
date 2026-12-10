namespace QuestClass.Core.Common.Game
{
    /// <summary>Sends points to Game (SCRUM-103: Game's internal rewards endpoint, called with a service token).</summary>
    public interface IGameRewards
    {
        /// <summary>
        /// Sends the reward; true once Game has recorded it (also when it had recorded the same source key before),
        /// false when it could not be sent. A failure is logged, never thrown: the caller keeps what it saved and sends
        /// the points again the next time.
        /// </summary>
        Task<bool> TrySendAsync(GameReward reward, CancellationToken cancellationToken = default);
    }
}
