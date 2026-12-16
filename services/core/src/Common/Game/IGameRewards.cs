namespace QuestClass.Core.Common.Game
{
    /// <summary>Sends points to Game (its internal rewards endpoint, SCRUM-103).</summary>
    public interface IGameRewards
    {
        /// <summary>
        /// Sends the reward; true once Game has recorded it (also when it had recorded the same reward before), false
        /// when it was refused or Game did not answer. A failure is logged, never thrown. After false Game may still
        /// have recorded the reward (only the answer got lost), so the caller sends exactly the same reward again: Game
        /// counts a source key once and refuses it with other contents.
        /// </summary>
        Task<bool> TrySendAsync(GameReward reward, CancellationToken cancellationToken = default);
    }
}
