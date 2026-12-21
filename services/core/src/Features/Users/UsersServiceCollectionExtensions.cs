using QuestClass.Core.Features.Users.ChangeRole;
using QuestClass.Core.Features.Users.DeleteAccount;
using QuestClass.Core.Features.Users.GetAccount;
using QuestClass.Core.Features.Users.GetProfile;
using QuestClass.Core.Features.Users.Import;
using QuestClass.Core.Features.Users.ListAccounts;
using QuestClass.Core.Features.Users.RestoreAccount;
using QuestClass.Core.Features.Users.UpdateAvatar;
using QuestClass.Core.Features.Users.UpdateProfile;

namespace QuestClass.Core.Features.Users
{
    public static class UsersServiceCollectionExtensions
    {
        /// <summary>
        /// Account import from CSV and the teacher role (admin), and the student's own profile (nickname, avatar).
        /// </summary>
        public static IServiceCollection AddUsersFeature(this IServiceCollection services)
        {
            services.AddScoped<ImportUsersHandler>();
            services.AddScoped<ChangeUserRoleHandler>();
            services.AddScoped<GetProfileHandler>();
            services.AddScoped<UpdateProfileHandler>();
            services.AddScoped<UpdateAvatarHandler>();
            services.AddScoped<ListAccountsHandler>();
            services.AddScoped<GetAccountHandler>();
            services.AddScoped<DeleteAccountHandler>();
            services.AddScoped<RestoreAccountHandler>();

            return services;
        }
    }
}
