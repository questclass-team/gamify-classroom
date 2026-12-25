using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Users.Shared
{
    /// <summary>An account as the administrator's list shows it.</summary>
    /// <param name="Id">The account's id.</param>
    /// <param name="Login">The LABS login.</param>
    /// <param name="DisplayName">"First Last".</param>
    /// <param name="FirstName">The first name.</param>
    /// <param name="LastName">The last name.</param>
    /// <param name="Role">admin, teacher or student.</param>
    /// <param name="CreatedAt">When it was imported (or created as the first administrator).</param>
    /// <param name="LastLoginAt">The last sign-in, or null when it never signed in.</param>
    /// <param name="DeletedAt">When an administrator deleted it, or null.</param>
    public sealed record AdminUserResponse(
        Guid Id,
        string Login,
        string DisplayName,
        string FirstName,
        string LastName,
        string Role,
        DateTimeOffset CreatedAt,
        DateTimeOffset? LastLoginAt,
        DateTimeOffset? DeletedAt);

    /// <summary>The account card: the account and its groups.</summary>
    /// <param name="Id">The account's id.</param>
    /// <param name="Login">The LABS login.</param>
    /// <param name="DisplayName">"First Last".</param>
    /// <param name="FirstName">The first name.</param>
    /// <param name="LastName">The last name.</param>
    /// <param name="Role">admin, teacher or student.</param>
    /// <param name="CreatedAt">When it was imported (or created as the first administrator).</param>
    /// <param name="LastLoginAt">The last sign-in, or null when it never signed in.</param>
    /// <param name="DeletedAt">When an administrator deleted it, or null.</param>
    /// <param name="Groups">The groups it leads or attends, active ones first.</param>
    public sealed record AdminUserDetailResponse(
        Guid Id,
        string Login,
        string DisplayName,
        string FirstName,
        string LastName,
        string Role,
        DateTimeOffset CreatedAt,
        DateTimeOffset? LastLoginAt,
        DateTimeOffset? DeletedAt,
        IReadOnlyList<AdminUserGroupResponse> Groups);

    /// <param name="Id">The group's id.</param>
    /// <param name="Name">The group's name.</param>
    /// <param name="Relation">teacher when the account leads the group, student when it attends it.</param>
    /// <param name="ArchivedAt">When the group was archived, or null while it is active.</param>
    public sealed record AdminUserGroupResponse(Guid Id, string Name, string Relation, DateTimeOffset? ArchivedAt);

    public static class AdminUserMappings
    {
        public static AdminUserResponse ToAdminUserResponse(this User user)
        {
            return new AdminUserResponse(
                user.Id,
                user.Login,
                user.DisplayName,
                user.FirstName,
                user.LastName,
                user.Role.ToApiName(),
                user.CreatedAt,
                user.LastLoginAt,
                user.DeletedAt);
        }

        public static AdminUserDetailResponse ToAdminUserDetailResponse(
            this User user,
            IReadOnlyList<AccountGroup> groups)
        {
            return new AdminUserDetailResponse(
                user.Id,
                user.Login,
                user.DisplayName,
                user.FirstName,
                user.LastName,
                user.Role.ToApiName(),
                user.CreatedAt,
                user.LastLoginAt,
                user.DeletedAt,
                groups
                    .Select(row => new AdminUserGroupResponse(
                        row.Group.Id,
                        row.Group.Name,
                        row.AsTeacher ? Role.Teacher.ToApiName() : Role.Student.ToApiName(),
                        row.Group.ArchivedAt))
                    .ToList());
        }
    }
}
