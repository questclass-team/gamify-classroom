using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Users.Shared;

namespace QuestClass.Core.Features.Users.GetAccount
{
    [Route("api/core/admin/users/{login}")]
    [Tags("Users")]
    public sealed class GetAccountEndpoint : ApiControllerBase
    {
        /// <summary>
        /// The account card (admin only), also of a deleted account: the account and every group it leads or attends,
        /// active ones first.
        /// </summary>
        /// <param name="login">The account's LABS login, in any letter case.</param>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="200">The account and its groups.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not an admin.</response>
        /// <response code="404">No account with this login.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Admin)]
        [ProducesResponseType(typeof(AdminUserDetailResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<ActionResult<AdminUserDetailResponse>> Handle(
            string login,
            [FromServices] GetAccountHandler handler,
            CancellationToken cancellationToken)
        {
            var result = await handler.HandleAsync(login, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return Ok(result.Value);
        }
    }
}
