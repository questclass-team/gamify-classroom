using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Stats.GetAdminStats
{
    [Route("api/core/admin/stats")]
    [Tags("Admin stats")]
    public sealed class GetAdminStatsEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Counts for the administrator's Kokpit (admin only): accounts by role, deleted and never signed in, active
        /// and archived groups, and accounts that signed in within the last 7 and 30 days.
        /// </summary>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="200">The counts.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not an admin.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Admin)]
        [ProducesResponseType(typeof(AdminStatsResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        public async Task<ActionResult<AdminStatsResponse>> Handle(
            [FromServices] GetAdminStatsHandler handler,
            CancellationToken cancellationToken)
        {
            var result = await handler.HandleAsync(cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return Ok(result.Value);
        }
    }
}
