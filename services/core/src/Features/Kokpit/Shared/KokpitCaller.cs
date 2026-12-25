using System.Security.Claims;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Kokpit.Shared
{
    /// <summary>
    /// A teacher or a student on their own Kokpit. Their groups are those they lead or are in; everything else there is
    /// personal, so nobody else's id is ever taken from a request.
    /// </summary>
    public sealed record KokpitCaller(Guid Id, Role Role);

    public static class KokpitCallerExtensions
    {
        /// <summary>The caller behind the token (the policy has let in only teachers and students), or null without an id.</summary>
        public static KokpitCaller? GetKokpitCaller(this ClaimsPrincipal principal)
        {
            return principal.GetUserId() is { } id
                ? new KokpitCaller(id, principal.IsInRole(Role.Teacher.ToApiName()) ? Role.Teacher : Role.Student)
                : null;
        }
    }
}
