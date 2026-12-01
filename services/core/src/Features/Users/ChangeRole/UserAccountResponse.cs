namespace QuestClass.Core.Features.Users.ChangeRole
{
    /// <summary>An account as the admin sees it; the same shape as <c>CurrentUser</c> in the frontend.</summary>
    /// <param name="Id">User id.</param>
    /// <param name="Login">Faculty LDAP login, lower-case.</param>
    /// <param name="DisplayName">"First Last".</param>
    /// <param name="Role">"student", "teacher" or "admin".</param>
    public sealed record UserAccountResponse(Guid Id, string Login, string DisplayName, string Role);
}
