using QuestClass.Core.Common.AuditLog;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Users.ChangeRole
{
    /// <summary>
    /// The admin grants or takes away the teacher role of an existing account (FR-05). The administrator role never
    /// changes. A teacher keeps the role while they have active groups, and a student does not become a teacher while
    /// they are a member of an active group. The new role is in the user's token at the latest after the next refresh.
    /// </summary>
    public sealed class ChangeUserRoleHandler
    {
        private readonly IUserRepository _userRepository;
        private readonly IGroupRepository _groupRepository;
        private readonly TimeProvider _timeProvider;
        private readonly ILogger<ChangeUserRoleHandler> _logger;

        public ChangeUserRoleHandler(
            IUserRepository userRepository,
            IGroupRepository groupRepository,
            TimeProvider timeProvider,
            ILogger<ChangeUserRoleHandler> logger)
        {
            _userRepository = userRepository;
            _groupRepository = groupRepository;
            _timeProvider = timeProvider;
            _logger = logger;
        }

        /// <remarks><see cref="ChangeUserRoleValidator"/> has already checked that the role is teacher or student.</remarks>
        public async Task<Result<UserAccountResponse>> HandleAsync(
            Guid adminId,
            string login,
            ChangeUserRoleRequest request,
            CancellationToken cancellationToken = default)
        {
            if (!ChangeUserRoleValidator.TryGetGrantableRole(request.Role, out var newRole))
            {
                throw new InvalidOperationException("The request must be validated before it is handled.");
            }

            var user = await _userRepository.GetByLoginAsync(login, cancellationToken);

            if (user is null)
            {
                return Result<UserAccountResponse>.Failure(UserRoleErrors.UserNotFound());
            }

            if (user.Role == Role.Admin)
            {
                return Result<UserAccountResponse>.Failure(UserRoleErrors.AdminRoleLocked());
            }

            if (user.Role == newRole)
            {
                // Setting the current role again changes nothing.
                return Result<UserAccountResponse>.Success(ToResponse(user, newRole));
            }

            if (newRole == Role.Student)
            {
                var activeGroups = await _groupRepository.CountActiveByTeacherAsync(user.Id, cancellationToken);

                if (activeGroups > 0)
                {
                    return Result<UserAccountResponse>.Failure(UserRoleErrors.TeacherHasActiveGroups(activeGroups));
                }
            }
            else
            {
                var activeGroups = await _groupRepository.CountActiveMembershipsAsync(user.Id, cancellationToken);

                if (activeGroups > 0)
                {
                    return Result<UserAccountResponse>.Failure(UserRoleErrors.StudentInActiveGroups(activeGroups));
                }
            }

            var auditEvent = AuditEvents.RoleChanged(adminId, user, user.Role, newRole, _timeProvider.GetUtcNow());
            await _userRepository.SetRoleAsync(user.Id, newRole, auditEvent, cancellationToken);

            _logger.LogInformation(
                "User role changed. UserId: {UserId}, From: {From}, To: {To}, AdminId: {AdminId}",
                user.Id,
                user.Role.ToApiName(),
                newRole.ToApiName(),
                adminId);

            return Result<UserAccountResponse>.Success(ToResponse(user, newRole));
        }

        private static UserAccountResponse ToResponse(User user, Role role)
        {
            return new UserAccountResponse(user.Id, user.Login, user.DisplayName, role.ToApiName());
        }
    }
}
