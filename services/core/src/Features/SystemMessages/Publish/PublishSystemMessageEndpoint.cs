using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.SystemMessages.Shared;

namespace QuestClass.Core.Features.SystemMessages.Publish
{
    [Route("api/core/admin/system-message")]
    [Tags("System message")]
    public sealed class PublishSystemMessageEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Publishes the system message (admin only), replacing the current one. Every signed-in user sees it until
        /// <c>expiresAt</c>; the change is recorded in the event log.
        /// </summary>
        /// <param name="request">The text, level and expiry.</param>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="200">The message as it is shown now.</response>
        /// <response code="400">
        /// The text is empty or longer than 300 characters, the level is not info or warning, or expiresAt is
        /// missing, in the past or more than 30 days ahead; <c>errors</c> names the field.
        /// </response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not an admin.</response>
        [HttpPut]
        [Authorize(Policy = AuthPolicies.Admin)]
        [ProducesResponseType(typeof(SystemMessageResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        public async Task<ActionResult<SystemMessageResponse>> Handle(
            PublishSystemMessageRequest request,
            [FromServices] PublishSystemMessageHandler handler,
            CancellationToken cancellationToken)
        {
            var adminId = User.GetUserId();

            if (adminId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(adminId.Value, request, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return Ok(result.Value);
        }
    }
}
