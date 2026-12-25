using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Users.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Users.ListAccounts
{
    /// <summary>
    /// The administrator looks through the accounts (FR-04): by name or login, role, last sign-in, active or deleted,
    /// one page at a time.
    /// </summary>
    public sealed class ListAccountsHandler
    {
        private readonly IUserRepository _userRepository;

        public ListAccountsHandler(IUserRepository userRepository)
        {
            _userRepository = userRepository;
        }

        /// <remarks><see cref="ListAccountsValidator"/> has already checked every value.</remarks>
        public async Task<Result<PagedResponse<AdminUserResponse>>> HandleAsync(
            ListAccountsRequest request,
            CancellationToken cancellationToken = default)
        {
            if (!QueryValues.TryParseNumber(request.Page, 1, 1, int.MaxValue, out var page)
                || !QueryValues.TryParseNumber(
                    request.PageSize,
                    ListAccountsRequest.DefaultPageSize,
                    1,
                    ListAccountsRequest.MaxPageSize,
                    out var pageSize))
            {
                throw new InvalidOperationException("The request must be validated before it is handled.");
            }

            var result = await _userRepository.SearchForAdminAsync(request.ToFilter(), page, pageSize, cancellationToken);

            return Result<PagedResponse<AdminUserResponse>>.Success(new PagedResponse<AdminUserResponse>(
                result.Items.Select(user => user.ToAdminUserResponse()).ToList(),
                result.Total,
                page,
                pageSize));
        }
    }
}
