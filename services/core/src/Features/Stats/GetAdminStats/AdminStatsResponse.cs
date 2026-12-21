namespace QuestClass.Core.Features.Stats.GetAdminStats
{
    /// <summary>What the administrator's Kokpit counts.</summary>
    /// <param name="Accounts">Accounts by role.</param>
    /// <param name="Groups">Groups by state.</param>
    /// <param name="ActiveUsers">Accounts (not deleted) that signed in lately.</param>
    public sealed record AdminStatsResponse(AccountStats Accounts, GroupStats Groups, ActiveUserStats ActiveUsers);

    /// <param name="Total">Every account that is not deleted.</param>
    /// <param name="Admins">Administrators (not deleted).</param>
    /// <param name="Teachers">Teachers (not deleted).</param>
    /// <param name="Students">Students (not deleted).</param>
    /// <param name="Deleted">Deleted accounts (not in total).</param>
    /// <param name="NeverLoggedIn">Accounts (not deleted) that never signed in.</param>
    public sealed record AccountStats(int Total, int Admins, int Teachers, int Students, int Deleted, int NeverLoggedIn);

    /// <param name="Active">Groups that are not archived.</param>
    /// <param name="Archived">Archived groups.</param>
    public sealed record GroupStats(int Active, int Archived);

    /// <param name="Last7Days">Accounts that last signed in within the last 7 days.</param>
    /// <param name="Last30Days">Accounts that last signed in within the last 30 days.</param>
    public sealed record ActiveUserStats(int Last7Days, int Last30Days);
}
