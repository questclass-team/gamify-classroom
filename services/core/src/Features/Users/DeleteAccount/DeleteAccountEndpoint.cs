using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Users.DeleteAccount
{
    [Route("api/core/admin/users/{login}")]
    [Tags("Users")]
    public sealed class DeleteAccountEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Deletes an account (admin only). It is a soft delete: the account can no longer sign in, its sessions end and
        /// it leaves the active list and the student search; its groups and game history stay, and
        /// <c>POST …/restore</c> brings it back. Recorded in the event log.
        /// </summary>
        /// <param name="login">The account's LABS login, in any letter case.</param>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="204">The account is deleted (also when it already was).</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not an admin.</response>
        /// <response code="404">No account with this login.</response>
        /// <response code="409">
        /// The account is an admin, or a teacher who still leads active groups (<c>detail</c> gives their number).
        /// </response>
        [HttpDelete]
        [Authorize(Policy = AuthPolicies.Admin)]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<IActionResult> Handle(
            string login,
            [FromServices] DeleteAccountHandler handler,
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

            return NoContent();
        }
    }
}
