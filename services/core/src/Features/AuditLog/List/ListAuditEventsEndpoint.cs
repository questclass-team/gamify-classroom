using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Features.AuditLog.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.AuditLog.List
{
    [Route("api/core/admin/events")]
    [Tags("Event log")]
    public sealed class ListAuditEventsEndpoint : ApiControllerBase
    {
        /// <summary>
        /// The event log (admin only), newest first: failed logins, CSV imports, role changes, archived groups, deleted
        /// and restored accounts and changes of the system message, each with who did it, when and to what. Every
        /// filter may be left out; the time range is [from, to).
        /// </summary>
        /// <param name="request">The filters and the page.</param>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="200">One page of matching entries and how many match in all.</response>
        /// <response code="400">
        /// An unknown type, a date that is not ISO 8601, to not later than from, or a wrong page or pageSize;
        /// <c>errors</c> names the parameter.
        /// </response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not an admin.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Admin)]
        [ProducesResponseType(typeof(PagedResponse<AuditEventResponse>), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        public async Task<ActionResult<PagedResponse<AuditEventResponse>>> Handle(
            [FromQuery] ListAuditEventsRequest request,
            [FromServices] ListAuditEventsHandler handler,
            CancellationToken cancellationToken)
        {
            var result = await handler.HandleAsync(request, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return Ok(result.Value);
        }
    }
}
