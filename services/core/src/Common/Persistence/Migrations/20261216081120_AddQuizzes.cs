using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace QuestClass.Core.Common.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddQuizzes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_course_activities_kind",
                schema: "core",
                table: "course_activities");

            migrationBuilder.CreateTable(
                name: "quizzes",
                schema: "core",
                columns: table => new
                {
                    activity_id = table.Column<Guid>(type: "uuid", nullable: false),
                    opens_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    time_limit_minutes = table.Column<int>(type: "integer", nullable: true),
                    attempts_allowed = table.Column<int>(type: "integer", nullable: false),
                    grading = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    reveal = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    question_count = table.Column<int>(type: "integer", nullable: false),
                    max_points = table.Column<decimal>(type: "numeric(6,2)", precision: 6, scale: 2, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_quizzes", x => x.activity_id);
                    table.CheckConstraint("ck_quizzes_grading", "grading IN ('best', 'last')");
                    table.CheckConstraint("ck_quizzes_limits", "attempts_allowed BETWEEN 1 AND 10 AND (time_limit_minutes IS NULL OR time_limit_minutes BETWEEN 1 AND 300)");
                    table.CheckConstraint("ck_quizzes_questions", "question_count BETWEEN 0 AND 50 AND (question_count = 0) = (max_points = 0)");
                    table.CheckConstraint("ck_quizzes_reveal", "reveal IN ('immediately', 'afterClose', 'never')");
                    table.ForeignKey(
                        name: "fk_quizzes_course_activities_activity_id",
                        column: x => x.activity_id,
                        principalSchema: "core",
                        principalTable: "course_activities",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "quiz_attempts",
                schema: "core",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    activity_id = table.Column<Guid>(type: "uuid", nullable: false),
                    student_id = table.Column<Guid>(type: "uuid", nullable: false),
                    number = table.Column<int>(type: "integer", nullable: false),
                    started_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    deadline = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    submitted_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    points = table.Column<decimal>(type: "numeric(6,2)", precision: 6, scale: 2, nullable: true),
                    timed_out = table.Column<bool>(type: "boolean", nullable: false),
                    answers = table.Column<string>(type: "jsonb", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_quiz_attempts", x => x.id);
                    table.CheckConstraint("ck_quiz_attempts_number", "number >= 1");
                    table.CheckConstraint("ck_quiz_attempts_submitted", "(submitted_at IS NULL) = (points IS NULL) AND (points IS NULL OR points >= 0) AND (submitted_at IS NOT NULL OR NOT timed_out)");
                    table.ForeignKey(
                        name: "fk_quiz_attempts_quizzes_activity_id",
                        column: x => x.activity_id,
                        principalSchema: "core",
                        principalTable: "quizzes",
                        principalColumn: "activity_id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_quiz_attempts_users_student_id",
                        column: x => x.student_id,
                        principalSchema: "core",
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "quiz_questions",
                schema: "core",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    activity_id = table.Column<Guid>(type: "uuid", nullable: false),
                    position = table.Column<int>(type: "integer", nullable: false),
                    type = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    prompt = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    points = table.Column<decimal>(type: "numeric(4,1)", precision: 4, scale: 1, nullable: false),
                    options = table.Column<string>(type: "jsonb", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_quiz_questions", x => x.id);
                    table.CheckConstraint("ck_quiz_questions_points", "points BETWEEN 0.5 AND 100 AND points * 2 = trunc(points * 2)");
                    table.CheckConstraint("ck_quiz_questions_prompt_not_blank", "btrim(prompt) <> ''");
                    table.CheckConstraint("ck_quiz_questions_type", "type IN ('single', 'multiple')");
                    table.ForeignKey(
                        name: "fk_quiz_questions_quizzes_activity_id",
                        column: x => x.activity_id,
                        principalSchema: "core",
                        principalTable: "quizzes",
                        principalColumn: "activity_id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "quiz_rewards",
                schema: "core",
                columns: table => new
                {
                    activity_id = table.Column<Guid>(type: "uuid", nullable: false),
                    student_id = table.Column<Guid>(type: "uuid", nullable: false),
                    rewarded_points = table.Column<int>(type: "integer", nullable: false),
                    pending_reward_awarded_by = table.Column<string>(type: "character varying(36)", maxLength: 36, nullable: true),
                    pending_reward_points = table.Column<int>(type: "integer", nullable: true),
                    pending_reward_reason = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_quiz_rewards", x => new { x.activity_id, x.student_id });
                    table.CheckConstraint("ck_quiz_rewards_pending_reward", "(pending_reward_points IS NULL) = (pending_reward_reason IS NULL) AND (pending_reward_points IS NULL) = (pending_reward_awarded_by IS NULL) AND (pending_reward_points IS NULL OR pending_reward_points > 0)");
                    table.CheckConstraint("ck_quiz_rewards_rewarded_points", "rewarded_points >= 0");
                    table.ForeignKey(
                        name: "fk_quiz_rewards_quizzes_activity_id",
                        column: x => x.activity_id,
                        principalSchema: "core",
                        principalTable: "quizzes",
                        principalColumn: "activity_id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_quiz_rewards_users_student_id",
                        column: x => x.student_id,
                        principalSchema: "core",
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.AddCheckConstraint(
                name: "ck_course_activities_kind",
                schema: "core",
                table: "course_activities",
                sql: "kind IN ('page', 'link', 'file', 'meeting', 'assignment', 'quiz')");

            migrationBuilder.CreateIndex(
                name: "ix_quiz_attempts_activity_id_student_id",
                schema: "core",
                table: "quiz_attempts",
                columns: new[] { "activity_id", "student_id" },
                unique: true,
                filter: "submitted_at IS NULL");

            migrationBuilder.CreateIndex(
                name: "ix_quiz_attempts_activity_id_student_id_number",
                schema: "core",
                table: "quiz_attempts",
                columns: new[] { "activity_id", "student_id", "number" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_quiz_attempts_student_id",
                schema: "core",
                table: "quiz_attempts",
                column: "student_id");

            migrationBuilder.CreateIndex(
                name: "ix_quiz_questions_activity_id_position",
                schema: "core",
                table: "quiz_questions",
                columns: new[] { "activity_id", "position" });

            migrationBuilder.CreateIndex(
                name: "ix_quiz_rewards_student_id",
                schema: "core",
                table: "quiz_rewards",
                column: "student_id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "quiz_attempts",
                schema: "core");

            migrationBuilder.DropTable(
                name: "quiz_questions",
                schema: "core");

            migrationBuilder.DropTable(
                name: "quiz_rewards",
                schema: "core");

            migrationBuilder.DropTable(
                name: "quizzes",
                schema: "core");

            migrationBuilder.DropCheckConstraint(
                name: "ck_course_activities_kind",
                schema: "core",
                table: "course_activities");

            migrationBuilder.AddCheckConstraint(
                name: "ck_course_activities_kind",
                schema: "core",
                table: "course_activities",
                sql: "kind IN ('page', 'link', 'file', 'meeting', 'assignment')");
        }
    }
}
