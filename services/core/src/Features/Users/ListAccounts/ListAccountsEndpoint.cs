using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Users.Shared;

namespace QuestClass.Core.Features.Users.ListAccounts
{
    [Route("api/core/admin/users")]
    [Tags("Users")]
    public sealed class ListAccountsEndpoint : ApiControllerBase
    {
        /// <summary>
        /// The accounts (admin only), in Polish alphabetical order of last name, first name and login. Every filter may
        /// be left out: query (part of the login or of "First Last"), role, lastLoginBefore or neverLoggedIn, and status
        /// (active by default, or deleted).
        /// </summary>
        /// <param name="request">The filters and the page.</param>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="200">One page of matching accounts and how many match in all.</response>
        /// <response code="400">A value out of range; <c>errors</c> names the parameter.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not an admin.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Admin)]
        [ProducesResponseType(typeof(PagedResponse<AdminUserResponse>), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        public async Task<ActionResult<PagedResponse<AdminUserResponse>>> Handle(
            [FromQuery] ListAccountsRequest request,
            [FromServices] ListAccountsHandler handler,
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
