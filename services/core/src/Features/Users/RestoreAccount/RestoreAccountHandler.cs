using QuestClass.Core.Common.AuditLog;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Users.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Users.RestoreAccount
{
    /// <summary>
    /// The administrator brings a deleted account back: it can sign in again, with the role, groups and nickname it
    /// had.
    /// </summary>
    public sealed class RestoreAccountHandler
    {
        private readonly IUserRepository _userRepository;
        private readonly IGroupRepository _groupRepository;
        private readonly TimeProvider _timeProvider;
        private readonly ILogger<RestoreAccountHandler> _logger;

        public RestoreAccountHandler(
            IUserRepository userRepository,
            IGroupRepository groupRepository,
            TimeProvider timeProvider,
            ILogger<RestoreAccountHandler> logger)
        {
            _userRepository = userRepository;
            _groupRepository = groupRepository;
            _timeProvider = timeProvider;
            _logger = logger;
        }

        /// <summary>An active account is returned unchanged.</summary>
        public async Task<Result<AdminUserDetailResponse>> HandleAsync(
            Guid adminId,
            string login,
            CancellationToken cancellationToken = default)
        {
            var user = await _userRepository.GetByLoginIncludingDeletedAsync(login, cancellationToken);

            if (user is null)
            {
                return Result<AdminUserDetailResponse>.Failure(AccountErrors.NotFound());
            }

            if (user.IsDeleted)
            {
                var restored = await _userRepository.TryRestoreAsync(
                    user.Id,
                    AuditEvents.AccountRestored(adminId, user, _timeProvider.GetUtcNow()),
                    cancellationToken);

                if (restored)
                {
                    _logger.LogInformation("Account restored. UserId: {UserId}, AdminId: {AdminId}", user.Id, adminId);
                }

                // Read again: the account as it is now, also when a concurrent request restored it first.
                user = await _userRepository.GetByLoginIncludingDeletedAsync(login, cancellationToken)
                    ?? throw new InvalidOperationException("Accounts are never removed from the database.");
            }

            var groups = await _groupRepository.GetAccountGroupsAsync(user.Id, cancellationToken);

            return Result<AdminUserDetailResponse>.Success(user.ToAdminUserDetailResponse(groups));
        }
    }
}
