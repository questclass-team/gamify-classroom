using QuestClass.Core.Common.AuditLog;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Users.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Users.DeleteAccount
{
    /// <summary>
    /// The administrator deletes an account (FR-04). It is a soft delete: the account can no longer sign in and its
    /// sessions end, but its group memberships and its history in the game stay, and it can be restored. Administrator
    /// accounts are never deleted, nor teachers who still lead active groups.
    /// </summary>
    /// <remarks>
    /// An access token already issued keeps working until it expires (at most 15 minutes), as after a role change:
    /// checking the account on every request would cost a database query on every call of the API.
    /// </remarks>
    public sealed class DeleteAccountHandler
    {
        private readonly IUserRepository _userRepository;
        private readonly IGroupRepository _groupRepository;
        private readonly TimeProvider _timeProvider;
        private readonly ILogger<DeleteAccountHandler> _logger;

        public DeleteAccountHandler(
            IUserRepository userRepository,
            IGroupRepository groupRepository,
            TimeProvider timeProvider,
            ILogger<DeleteAccountHandler> logger)
        {
            _userRepository = userRepository;
            _groupRepository = groupRepository;
            _timeProvider = timeProvider;
            _logger = logger;
        }

        /// <summary>Succeeds also when the account already was deleted; then nothing changes.</summary>
        public async Task<Result> HandleAsync(Guid adminId, string login, CancellationToken cancellationToken = default)
        {
            var user = await _userRepository.GetByLoginIncludingDeletedAsync(login, cancellationToken);

            if (user is null)
            {
                return Result.Failure(AccountErrors.NotFound());
            }

            if (user.IsDeleted)
            {
                return Result.Success();
            }

            if (user.Role == Role.Admin)
            {
                return Result.Failure(AccountErrors.AdminCannotBeDeleted());
            }

            var activeGroups = await _groupRepository.CountActiveByTeacherAsync(user.Id, cancellationToken);

            if (activeGroups > 0)
            {
                return Result.Failure(AccountErrors.TeacherHasActiveGroups(activeGroups));
            }

            var now = _timeProvider.GetUtcNow().ToDatabasePrecision();

            if (await _userRepository.TrySoftDeleteAsync(
                    user.Id,
                    now,
                    AuditEvents.AccountDeleted(adminId, user, now),
                    cancellationToken))
            {
                _logger.LogInformation("Account deleted. UserId: {UserId}, AdminId: {AdminId}", user.Id, adminId);
            }

            return Result.Success();
        }
    }
}
