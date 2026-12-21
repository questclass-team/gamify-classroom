using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Features.SystemMessages.Shared;

namespace QuestClass.Core.Features.SystemMessages.Get
{
    [Route("api/core/system-message")]
    [Tags("System message")]
    public sealed class GetSystemMessageEndpoint : ApiControllerBase
    {
        /// <summary>
        /// The system message for any signed-in user (the banner above every page), as long as it has not expired.
        /// </summary>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="200">The message.</response>
        /// <response code="204">There is no message, or it has expired.</response>
        /// <response code="401">No valid access token.</response>
        [HttpGet]
        [ProducesResponseType(typeof(SystemMessageResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        public async Task<ActionResult<SystemMessageResponse>> Handle(
            [FromServices] GetSystemMessageHandler handler,
            CancellationToken cancellationToken)
        {
            var result = await handler.HandleAsync(cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return result.Value is null
                ? NoContent()
                : Ok(result.Value);
        }
    }
}
