using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Users.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Users.GetAccount
{
    /// <summary>The administrator opens an account card: the account, deleted ones too, and its groups.</summary>
    public sealed class GetAccountHandler
    {
        private readonly IUserRepository _userRepository;
        private readonly IGroupRepository _groupRepository;

        public GetAccountHandler(IUserRepository userRepository, IGroupRepository groupRepository)
        {
            _userRepository = userRepository;
            _groupRepository = groupRepository;
        }

        public async Task<Result<AdminUserDetailResponse>> HandleAsync(
            string login,
            CancellationToken cancellationToken = default)
        {
            var user = await _userRepository.GetByLoginIncludingDeletedAsync(login, cancellationToken);

            if (user is null)
            {
                return Result<AdminUserDetailResponse>.Failure(AccountErrors.NotFound());
            }

            var groups = await _groupRepository.GetAccountGroupsAsync(user.Id, cancellationToken);

            return Result<AdminUserDetailResponse>.Success(user.ToAdminUserDetailResponse(groups));
        }
    }
}
