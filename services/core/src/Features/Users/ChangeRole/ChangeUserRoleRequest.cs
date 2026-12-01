namespace QuestClass.Core.Features.Users.ChangeRole
{
    /// <param name="Role">
    /// The new role: <c>"teacher"</c> grants the teacher role, <c>"student"</c> takes it away (any letter case).
    /// </param>
    public sealed record ChangeUserRoleRequest(string? Role);
}
