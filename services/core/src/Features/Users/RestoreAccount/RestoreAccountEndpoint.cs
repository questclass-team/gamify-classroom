using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Users.Shared;

namespace QuestClass.Core.Features.Users.RestoreAccount
{
    [Route("api/core/admin/users/{login}/restore")]
    [Tags("Users")]
    public sealed class RestoreAccountEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Brings a deleted account back (admin only): it can sign in again, with its role, groups and nickname.
        /// Recorded in the event log.
        /// </summary>
        /// <param name="login">The account's LABS login, in any letter case.</param>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="200">The account card (an active account comes back unchanged).</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not an admin.</response>
        /// <response code="404">No account with this login.</response>
        [HttpPost]
        [Authorize(Policy = AuthPolicies.Admin)]
        [ProducesResponseType(typeof(AdminUserDetailResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<ActionResult<AdminUserDetailResponse>> Handle(
            string login,
            [FromServices] RestoreAccountHandler handler,
            CancellationToken cancellationToken)
        {
            var adminId = User.GetUserId();

            if (adminId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(adminId.Value, login, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return Ok(result.Value);
        }
    }
}
