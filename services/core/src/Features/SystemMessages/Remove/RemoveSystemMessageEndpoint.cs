using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.SystemMessages.Remove
{
    [Route("api/core/admin/system-message")]
    [Tags("System message")]
    public sealed class RemoveSystemMessageEndpoint : ApiControllerBase
    {
        /// <summary>Removes the system message (admin only); the removal is recorded in the event log.</summary>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="204">There is no message now (also when there was none).</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not an admin.</response>
        [HttpDelete]
        [Authorize(Policy = AuthPolicies.Admin)]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        public async Task<IActionResult> Handle(
            [FromServices] RemoveSystemMessageHandler handler,
            CancellationToken cancellationToken)
        {
            var adminId = User.GetUserId();

            if (adminId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(adminId.Value, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return NoContent();
        }
    }
}
