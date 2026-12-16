using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace QuestClass.Core.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPendingGameReward : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "pending_reward_awarded_by",
                schema: "core",
                table: "assignment_submissions",
                type: "character varying(36)",
                maxLength: 36,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "pending_reward_points",
                schema: "core",
                table: "assignment_submissions",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "pending_reward_reason",
                schema: "core",
                table: "assignment_submissions",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_assignment_submissions_pending_reward",
                schema: "core",
                table: "assignment_submissions",
                sql: "(pending_reward_points IS NULL) = (pending_reward_reason IS NULL) AND (pending_reward_points IS NULL) = (pending_reward_awarded_by IS NULL) AND (pending_reward_points IS NULL OR pending_reward_points > 0)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_assignment_submissions_pending_reward",
                schema: "core",
                table: "assignment_submissions");

            migrationBuilder.DropColumn(
                name: "pending_reward_awarded_by",
                schema: "core",
                table: "assignment_submissions");

            migrationBuilder.DropColumn(
                name: "pending_reward_points",
                schema: "core",
                table: "assignment_submissions");

            migrationBuilder.DropColumn(
                name: "pending_reward_reason",
                schema: "core",
                table: "assignment_submissions");
        }
    }
}
