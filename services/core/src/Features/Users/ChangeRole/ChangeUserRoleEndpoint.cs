using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Users.ChangeRole
{
    [Route("api/core/admin/users/{login}/role")]
    [Tags("Users")]
    public sealed class ChangeUserRoleEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Grants (<c>"teacher"</c>) or takes away (<c>"student"</c>) the teacher role of an existing account (admin
        /// only). The administrator role cannot be changed. A teacher who still has active groups keeps the role
        /// until the groups are archived; a student who is a member of an active group cannot become a teacher. The
        /// user's token carries the new role at the latest after its next refresh.
        /// </summary>
        /// <param name="login">The account's LABS login, in any letter case.</param>
        /// <param name="request">The new role.</param>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="200">The account with its role now (also when the role was already that one).</response>
        /// <response code="400">The role is not "teacher" or "student".</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not an admin.</response>
        /// <response code="404">No account with this login (or it was deleted).</response>
        /// <response code="409">
        /// The account is an admin, the teacher still has active groups, or the student is still in an active group;
        /// <c>detail</c> says which.
        /// </response>
        [HttpPut]
        [Authorize(Policy = AuthPolicies.Admin)]
        [ProducesResponseType(typeof(UserAccountResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<UserAccountResponse>> Handle(
            string login,
            ChangeUserRoleRequest request,
            [FromServices] ChangeUserRoleHandler handler,
            CancellationToken cancellationToken)
        {
            var adminId = User.GetUserId();

            if (adminId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(adminId.Value, login, request, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return Ok(result.Value);
        }
    }
}
