using QuestClass.Core.Common.Results;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Stats.GetAdminStats
{
    /// <summary>The administrator's Kokpit counts accounts, groups and the users who signed in lately.</summary>
    public sealed class GetAdminStatsHandler
    {
        private readonly IUserRepository _userRepository;
        private readonly IGroupRepository _groupRepository;
        private readonly TimeProvider _timeProvider;

        public GetAdminStatsHandler(
            IUserRepository userRepository,
            IGroupRepository groupRepository,
            TimeProvider timeProvider)
        {
            _userRepository = userRepository;
            _groupRepository = groupRepository;
            _timeProvider = timeProvider;
        }

        public async Task<Result<AdminStatsResponse>> HandleAsync(CancellationToken cancellationToken = default)
        {
            var now = _timeProvider.GetUtcNow();

            var accounts = await _userRepository.CountAccountsAsync(now.AddDays(-7), now.AddDays(-30), cancellationToken);
            var groups = await _groupRepository.CountGroupsAsync(cancellationToken);

            return Result<AdminStatsResponse>.Success(new AdminStatsResponse(
                new AccountStats(
                    accounts.Admins + accounts.Teachers + accounts.Students,
                    accounts.Admins,
                    accounts.Teachers,
                    accounts.Students,
                    accounts.Deleted,
                    accounts.NeverLoggedIn),
                new GroupStats(groups.Active, groups.Archived),
                new ActiveUserStats(accounts.ActiveSinceLastWeek, accounts.ActiveSinceLastMonth)));
        }
    }
}
